package com.SearchService.FiguringOut.dto;

import java.util.List;

public record BulkIndexResponse(int indexedCount, List<IndexedEvent> events) {

    public record IndexedEvent(

            String name,
            String description,
            String venue,
            String location) {
    }
}
