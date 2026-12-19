package training

import "sort"

// Score is a derived result. The server never stores it: it exists so that
// tests and support tooling can recompute TIMER-03 and TIMER-04 from the
// preserved evidence exactly as the client does.
type Score struct {
	DNF bool
	// Ms is the effective single or mean in milliseconds, at the display
	// precision of the timer rules. Zero when DNF.
	Ms int64
}

// Inspection penalties (WCA A3b and A4d), evaluated on the raw interval.
const (
	inspectionPlusTwo = 15_000
	inspectionDNF     = 17_000
	plusTwoMs         = 2_000
	longResultMs      = 600_000
)

// Effective applies the final decision once and truncates the single to
// 10 ms below ten minutes and to whole seconds otherwise.
func Effective(p AttemptPayload) Score {
	dnf := false
	plusTwos := 0
	if p.InspectionMs != nil {
		switch {
		case *p.InspectionMs >= inspectionDNF:
			dnf = true
		case *p.InspectionMs >= inspectionPlusTwo:
			plusTwos++
		}
	}
	for _, in := range p.Incidents {
		switch in.Penalty {
		case "DNF":
			dnf = true
		case "PLUS_TWO":
			plusTwos++
		}
	}
	if p.Override != nil {
		dnf, plusTwos = *p.Override == "DNF", 0
		if *p.Override == "PLUS_TWO" {
			plusTwos = 1
		}
	}
	if dnf || p.RawMs == nil {
		return Score{DNF: true}
	}
	ms := *p.RawMs + int64(plusTwos)*plusTwoMs
	if ms < longResultMs {
		return Score{Ms: ms / 10 * 10}
	}
	return Score{Ms: ms / 1000 * 1000}
}

// Ao5 averages the last five attempts given in training-v1 order. It drops
// exactly one best and one worst, sorts DNF last and rounds the mean half up
// to 10 ms below ten minutes and to whole seconds otherwise. ok is false
// with fewer than five attempts.
func Ao5(attempts []AttemptPayload) (score Score, ok bool) {
	if len(attempts) < 5 {
		return Score{}, false
	}
	last := attempts[len(attempts)-5:]
	singles := make([]Score, 0, 5)
	for _, a := range last {
		singles = append(singles, Effective(a))
	}
	sort.SliceStable(singles, func(i, j int) bool {
		if singles[i].DNF != singles[j].DNF {
			return !singles[i].DNF
		}
		return singles[i].Ms < singles[j].Ms
	})
	var sum int64
	for _, s := range singles[1:4] {
		if s.DNF {
			return Score{DNF: true}, true
		}
		sum += s.Ms
	}
	if sum < 3*longResultMs {
		return Score{Ms: (sum + 15) / 30 * 10}, true
	}
	return Score{Ms: (sum + 1500) / 3000 * 1000}, true
}
