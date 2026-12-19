package graphql

import (
	"encoding/json"
	"strconv"

	"github.com/RenzoGT/cubecore/services/api/internal/training"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/model"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/scalar"
)

func trainingOperations(in []model.TrainingOperationInput) []training.Operation {
	ops := make([]training.Operation, len(in))
	for i, o := range in {
		ops[i] = training.Operation{
			OperationID: o.OperationID, Kind: string(o.Kind), EntityID: o.EntityID,
			Action: string(o.Action), ExpectedRevision: o.ExpectedRevision,
			Payload: json.RawMessage(o.Payload),
		}
	}
	return ops
}

func trainingChange(c training.Change) model.TrainingChange {
	out := model.TrainingChange{
		Sequence:    strconv.FormatInt(c.Sequence, 10),
		Kind:        model.TrainingEntityKind(c.Kind),
		EntityID:    c.EntityID.String(),
		Revision:    c.Revision,
		Payload:     scalar.JSON(c.Payload),
		CommittedAt: scalar.Millis(c.CommittedAt),
	}
	if c.DeletedAt != nil {
		d := scalar.Millis(*c.DeletedAt)
		out.DeletedAt = &d
	}
	return out
}

func trainingChanges(cs []training.Change) []model.TrainingChange {
	out := make([]model.TrainingChange, len(cs))
	for i, c := range cs {
		out[i] = trainingChange(c)
	}
	return out
}

func trainingPage(p training.Page) *model.TrainingChangePage {
	return &model.TrainingChangePage{Changes: trainingChanges(p.Changes), NextCursor: p.NextCursor, HasMore: p.HasMore}
}

func trainingResult(r training.Result) model.TrainingOperationResult {
	if r.Applied {
		return model.TrainingReceipt{
			OperationID: r.OperationID, Status: model.TrainingResultStatusApplied,
			EntityID: r.EntityID.String(), Revision: r.Revision, Sequence: strconv.FormatInt(r.Sequence, 10),
		}
	}
	out := model.TrainingRejection{
		OperationID: r.OperationID, Status: model.TrainingResultStatusRejected,
		Code: model.TrainingRejectionCode(r.Code), Reason: model.TrainingRejectionReason(r.Reason),
		CurrentRevision: r.CurrentRevision,
	}
	if r.Current != nil {
		c := trainingChange(*r.Current)
		out.Current = &c
	}
	return out
}
