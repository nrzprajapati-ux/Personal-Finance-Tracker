import { validationResult, matchedData } from 'express-validator';
import { ApiError } from '../utils/ApiError.js';

/**
 * Runs a list of express-validator chains, then rejects with 400 and a
 * field -> message map if any failed. On success req.valid holds only the
 * validated fields (unknown body keys are dropped).
 */
export function validate(chains) {
  return async (req, _res, next) => {
    for (const chain of chains) await chain.run(req);
    const result = validationResult(req);
    if (!result.isEmpty()) {
      const details = {};
      for (const e of result.array()) if (e.path && !details[e.path]) details[e.path] = e.msg;
      throw ApiError.badRequest('Please correct the highlighted fields', details);
    }
    req.valid = matchedData(req, { includeOptionals: true });
    next();
  };
}
