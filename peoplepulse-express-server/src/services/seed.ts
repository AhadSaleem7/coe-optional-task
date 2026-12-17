import { EMPLOYEES, POLICY_DOCS } from '../data/mockHrData.js';
import { EmployeeModel } from '../models/Employee.js';
import { PolicyChunkModel } from '../models/PolicyChunk.js';
import { chunkPolicyDocs } from './ragScoring.js';
import { logServer } from '../utils/logger.js';

export interface SeedOptions {
  reset?: boolean;
}

export async function seedDatabase(options: SeedOptions = {}): Promise<void> {
  if (options.reset) {
    await Promise.all([
      EmployeeModel.deleteMany({}),
      PolicyChunkModel.deleteMany({}),
    ]);
    logServer('Seed reset: employees and policy chunks cleared.');
  }

  const employeeOps = Object.values(EMPLOYEES).map((employee) => ({
    updateOne: {
      filter: { employeeId: employee.id },
      update: {
        $set: {
          name: employee.name,
          role: employee.role,
          department: employee.department,
          onProbation: employee.onProbation,
        },
        $setOnInsert: {
          leaveBalance: employee.leaveBalance,
        },
      },
      upsert: true,
    },
  }));

  if (employeeOps.length) {
    await EmployeeModel.bulkWrite(employeeOps);
  }

  const chunks = chunkPolicyDocs(POLICY_DOCS);
  const existingChunks = await PolicyChunkModel.find(
    {},
    { docId: 1, chunkIndex: 1, content: 1 },
  ).lean();
  const existingMap = new Map(
    existingChunks.map((chunk) => [`${chunk.docId}:${chunk.chunkIndex}`, chunk.content]),
  );

  const chunkOps = chunks.map((chunk) => {
    const key = `${chunk.docId}:${chunk.chunkIndex}`;
    const previousContent = existingMap.get(key);
    const contentChanged = previousContent !== undefined && previousContent !== chunk.content;
    const isNew = previousContent === undefined;

    const update: Record<string, unknown> = {
      $set: {
        docId: chunk.docId,
        title: chunk.title,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
      },
    };

    if (isNew || contentChanged) {
      (update.$set as Record<string, unknown>).embedding = [];
      (update.$set as Record<string, unknown>).embeddingModel = '';
    }

    return {
      updateOne: {
        filter: { docId: chunk.docId, chunkIndex: chunk.chunkIndex },
        update,
        upsert: true,
      },
    };
  });

  if (chunkOps.length) {
    await PolicyChunkModel.bulkWrite(chunkOps);
  }

  logServer('Database seeded.', {
    employees: Object.keys(EMPLOYEES).length,
    policyChunks: chunks.length,
  });
}
