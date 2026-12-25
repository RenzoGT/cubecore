package dm

import (
	"testing"
	"time"
)

// Test values only. The product numbers are undecided.
var (
	wide   = Limits{Contacts: 1 << 20, ContactWindow: 24 * time.Hour, SendsPerMinute: 1 << 20, ChecksPerMinute: 1 << 20}
	few    = Limits{Contacts: 2, ContactWindow: 24 * time.Hour, SendsPerMinute: 2, ChecksPerMinute: 3}
	single = Limits{Contacts: 1, ContactWindow: time.Hour, SendsPerMinute: 1, ChecksPerMinute: 9}
)

func TestContactRules(t *testing.T) {
	inWorld(t,
		testCase{"Nobody may contact without policy or limits", wide, testNobodyMayContactWithoutPolicyOrLimits},
		testCase{"Eligibility comes only from the policy", wide, testEligibilityComesOnlyFromThePolicy},
		testCase{"Reviewed access and pause sequences", wide, testReviewedAccessAndPauseSequences},
		testCase{"Decline stays private", wide, testDeclineStaysPrivate},
		testCase{"Requests belong to their two members", wide, testRequestsBelongToTheirTwoMembers},
		testCase{"Input is rejected before any write", wide, testInputIsRejectedBeforeAnyWrite},
		testCase{"Preference governs new contact only", wide, testPreferenceGovernsNewContactOnly},
		testCase{"Direct start and reopening", wide, testDirectStartAndReopening},
		testCase{"Storage refuses what no command may write", wide, testStorageRefusesWhatNoCommandMayWrite},
	)
}

func TestRepeatsAndLimits(t *testing.T) {
	inWorld(t,
		testCase{"Repeated operations answer from current access", wide, testRepeatedOperationsAnswerFromCurrentAccess},
		testCase{"Limits are separate and refusals cost one check", few, testLimitsAreSeparateAndRefusalsCostOneCheck},
		testCase{"Spent checks answer before the policy", few, testSpentChecksAnswerBeforeThePolicy},
	)
}

func TestRevisions(t *testing.T) {
	inWorld(t,
		testCase{"Block moves only the views it changes", wide, testBlockMovesOnlyTheViewsItChanges},
		testCase{"Status moves only the views it changes", wide, testStatusMovesOnlyTheViewsItChanges},
		testCase{"Block and its step commit together", wide, testBlockAndItsStepCommitTogether},
	)
}

func TestRevisionHistory(t *testing.T) {
	inWorld(t,
		testCase{"Revision moves exactly with the own view", wide, testRevisionMovesExactlyWithTheOwnView},
	)
}

func TestRaces(t *testing.T) {
	inWorld(t,
		testCase{"Reviewed races follow commit order", wide, testReviewedRacesFollowCommitOrder},
		testCase{"Mutual blocks serialize", wide, testMutualBlocksSerialize},
		testCase{"Concurrent status changes leave no stale revision", wide, testConcurrentStatusChangesLeaveNoStaleRevision},
		testCase{"Access changes serialize with commands", wide, testAccessChangesSerializeWithCommands},
		testCase{"Devices share budgets and receipts", single, testDevicesShareBudgetsAndReceipts},
	)
}

// Last in its database, because the restored tables have no grants.
func TestRollback(t *testing.T) {
	inWorld(t,
		testCase{"Rollback drops only private contact", wide, testRollbackDropsOnlyPrivateContact},
	)
}

func TestContention(t *testing.T) {
	inWorld(t,
		testCase{"Sustained contention finds no deadlock", wide, testSustainedContentionFindsNoDeadlock},
	)
}
