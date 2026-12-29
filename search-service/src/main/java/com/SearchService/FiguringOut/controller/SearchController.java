package com.SearchService.FiguringOut.controller;

import java.time.LocalDate;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.SearchService.FiguringOut.dto.SearchResponse;
import com.SearchService.FiguringOut.service.EventSearchService;

@Validated
@RestController
@RequestMapping("/v1/search")
public class SearchController {

	private final EventSearchService service;

	public SearchController(EventSearchService service) {
		this.service = service;
	}

	@GetMapping
	public SearchResponse search(
			@RequestParam(required = false) String q, // request= false says the q is optional from the request
			@RequestParam(required = false) String location,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "10") @Min(1) @Max(50) int size) {
		return service.search(q, location, date, page, size);
	}
}
