import { apiError, handleApiError } from "@/lib/api/response";
import {
  StudyInputError,
  StudyNotFoundError,
  StudySetupError,
} from "@/modules/study/service";

export function handleStudyRouteError(err: unknown) {
  if (err instanceof StudyInputError) {
    return apiError("BAD_REQUEST", err.message, 400);
  }
  if (err instanceof StudyNotFoundError) {
    return apiError("NOT_FOUND", err.message, 404);
  }
  if (err instanceof StudySetupError) {
    return apiError("INTERNAL_ERROR", err.message, 500);
  }
  return handleApiError(err);
}
