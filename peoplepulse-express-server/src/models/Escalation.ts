import { Schema, model, type InferSchemaType } from 'mongoose';

const escalationSchema = new Schema(
  {
    escalationId: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    summary: { type: String, required: true },
    status: { type: String, required: true, enum: ['OPEN', 'ACKNOWLEDGED', 'CLOSED'], default: 'OPEN' },
  },
  { timestamps: true },
);

export type EscalationDocument = InferSchemaType<typeof escalationSchema>;
export const EscalationModel = model('Escalation', escalationSchema);
