import { Schema, model, type InferSchemaType } from 'mongoose';

const interviewInviteSchema = new Schema(
  {
    inviteId: { type: String, required: true, unique: true, index: true },
    candidateEmail: { type: String, required: true },
    roleTitle: { type: String, required: true },
    suggestedQuestions: { type: [String], required: true },
    matchScore: { type: Number, required: true, min: 0, max: 100 },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'SENT', 'CANCELLED'],
      default: 'PENDING',
    },
  },
  { timestamps: true },
);

export type InterviewInviteDocument = InferSchemaType<typeof interviewInviteSchema>;
export const InterviewInviteModel = model('InterviewInvite', interviewInviteSchema);
