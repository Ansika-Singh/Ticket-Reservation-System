package com.SearchService.FiguringOut.dto;

import java.util.List;

public record SearchResponse(List<String> eventIds, int page, int size, long totalHits, long totalPages) {
}
