import { Schema, model, type InferSchemaType } from 'mongoose';

const leaveRequestSchema = new Schema(
  {
    employeeId: { type: String, required: true, index: true },
    leaveType: { type: String, required: true, enum: ['CL', 'EL'] },
    days: { type: Number, required: true, min: 1 },
    startDate: { type: String, required: true },
    status: { type: String, required: true, enum: ['APPLIED', 'REJECTED'] },
    reason: { type: String, default: '' },
  },
  { timestamps: true },
);

export type LeaveRequestDocument = InferSchemaType<typeof leaveRequestSchema>;
export const LeaveRequestModel = model('LeaveRequest', leaveRequestSchema);
