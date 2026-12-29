package com.SearchService.FiguringOut.controller;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;

import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.SearchService.FiguringOut.dto.BulkEventRequest;
import com.SearchService.FiguringOut.dto.BulkIndexResponse;
import com.SearchService.FiguringOut.dto.EventRequest;
import com.SearchService.FiguringOut.model.EventDocument;
import com.SearchService.FiguringOut.service.EventSearchService;

@Validated
@RestController
@RequestMapping("/internal/v1/events")
public class EventIndexController {

	private final EventSearchService service;

	public EventIndexController(EventSearchService service) {
		this.service = service;
	}

	@GetMapping
	public List<EventDocument> getAll(
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "10") @Min(1) @Max(50) int size) {
		return service.getAll(page, size);
	}

	@PutMapping("/{id}")
	public EventDocument index(@PathVariable String id, @Valid @RequestBody EventRequest request) {
		return service.index(id, request);
	}

	@PostMapping("/bulk")
	public BulkIndexResponse indexBulk(@NotEmpty @RequestBody List<@Valid BulkEventRequest> events) {
		return service.indexAll(events);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable String id) {
		service.delete(id);
	}
}
