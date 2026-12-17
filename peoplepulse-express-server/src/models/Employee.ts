import { Schema, model, type InferSchemaType } from 'mongoose';

const leaveBalanceSchema = new Schema(
  {
    CL: { type: Number, required: true, min: 0, default: 0 },
    EL: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const employeeSchema = new Schema(
  {
    employeeId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    role: { type: String, required: true },
    department: { type: String, required: true },
    onProbation: { type: Boolean, required: true, default: false },
    leaveBalance: { type: leaveBalanceSchema, required: true },
  },
  { timestamps: true },
);

export type EmployeeDocument = InferSchemaType<typeof employeeSchema>;
export const EmployeeModel = model('Employee', employeeSchema);
