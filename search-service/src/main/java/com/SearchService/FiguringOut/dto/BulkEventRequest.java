package com.SearchService.FiguringOut.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record BulkEventRequest(
		@NotBlank String id,
		@NotBlank @Size(max = 100) String name,
		@Size(max = 5000) String description,
		@NotBlank @Size(max = 200) String venue,
		@NotBlank @Size(max = 100) String location,
		@NotNull LocalDate eventDate,
		@NotBlank @Size(max = 100) String artistId) {
}
