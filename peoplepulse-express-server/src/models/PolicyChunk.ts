import { Schema, model, type InferSchemaType } from 'mongoose';

const policyChunkSchema = new Schema(
  {
    docId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    chunkIndex: { type: Number, required: true },
    content: { type: String, required: true },
    embedding: { type: [Number], default: [] },
    embeddingModel: { type: String, default: '' },
  },
  { timestamps: true },
);

policyChunkSchema.index({ docId: 1, chunkIndex: 1 }, { unique: true });

export type PolicyChunkDocument = InferSchemaType<typeof policyChunkSchema>;
export const PolicyChunkModel = model('PolicyChunk', policyChunkSchema);
