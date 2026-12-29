package com.BooKTheShow.FiguringOut.DTO;

import java.time.Instant;

// Standard error body from docs/api-contracts.md (ApiErrorShape).
public record ApiError(Instant timestamp, int status, String error, String message) {
}
