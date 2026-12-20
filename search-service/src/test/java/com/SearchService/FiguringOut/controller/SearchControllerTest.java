package com.SearchService.FiguringOut.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.SearchService.FiguringOut.dto.SearchResponse;
import com.SearchService.FiguringOut.exception.ElasticsearchUnavailableException;
import com.SearchService.FiguringOut.service.EventSearchService;

@WebMvcTest(controllers = { SearchController.class, EventIndexController.class })
class SearchControllerTest {

	@Autowired
	private MockMvc mockMvc;

	@MockitoBean
	private EventSearchService service;

	@Test
	void searchReturnsIdsAndPaginationMetadata() throws Exception {
		when(service.search(eq("jazz"), eq("Boston"), eq(LocalDate.of(2026, 12, 20)), eq(0), eq(10)))
				.thenReturn(new SearchResponse(List.of("event-42"), 0, 10, 1, 1));

		mockMvc.perform(get("/v1/search")
				.param("q", "jazz")
				.param("location", "Boston")
				.param("date", "2026-12-20"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.eventIds[0]").value("event-42"))
				.andExpect(jsonPath("$.totalHits").value(1))
				.andExpect(jsonPath("$.totalPages").value(1));
	}

	@Test
	void searchRejectsInvalidPageSizeAndDate() throws Exception {
		mockMvc.perform(get("/v1/search").param("size", "51"))
				.andExpect(status().isBadRequest());

		mockMvc.perform(get("/v1/search").param("date", "20-12-2026"))
				.andExpect(status().isBadRequest());
	}

	@Test
	void elasticsearchFailureReturnsServiceUnavailable() throws Exception {
		when(service.search(any(), any(), any(), anyInt(), anyInt()))
				.thenThrow(new ElasticsearchUnavailableException(new IllegalStateException("connection failed")));

		mockMvc.perform(get("/v1/search"))
				.andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.status").value(503));
	}

	@Test
	void invalidEventBodyReturnsBadRequest() throws Exception {
		mockMvc.perform(put("/internal/v1/events/event-42")
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"name":"","description":"A show","venue":"","location":"Boston","eventDate":"2026-12-20","artistId":"artist-42"}
						"""))
				.andExpect(status().isBadRequest());
	}

	@Test
	void bulkIndexRejectsEventsWithoutIds() throws Exception {
		mockMvc.perform(post("/internal/v1/events/bulk")
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						[{"id":"","name":"Jazz Night","description":"A show","venue":"The Hall","location":"Boston","eventDate":"2026-12-20","artistId":"artist-42"}]
						"""))
				.andExpect(status().isBadRequest());
	}

}
