package com.SearchService.FiguringOut.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.dao.DataAccessResourceFailureException;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.SearchService.FiguringOut.dto.EventRequest;
import com.SearchService.FiguringOut.exception.ElasticsearchUnavailableException;
import com.SearchService.FiguringOut.repository.EventSearchRepository;

@ExtendWith(MockitoExtension.class)
class EventSearchServiceTest {

	@Mock
	private EventSearchRepository repository;

	@InjectMocks
	private EventSearchService service;

	@Test
	void searchReturnsPageMetadataFromRepository() {
		when(repository.search("jazz", "New York", LocalDate.of(2026, 12, 20), 1, 10))
				.thenReturn(new EventSearchRepository.SearchResult(List.of("event-11"), 11));

		var response = service.search("jazz", "New York", LocalDate.of(2026, 12, 20), 1, 10);

		assertEquals(List.of("event-11"), response.eventIds());
		assertEquals(1, response.page());
		assertEquals(10, response.size());
		assertEquals(11, response.totalHits());
		assertEquals(2, response.totalPages());
	}

	@Test
	void searchTranslatesElasticsearchAvailabilityFailure() {
		when(repository.search(null, null, null, 0, 10))
				.thenThrow(new DataAccessResourceFailureException("connection failed"));

		assertThrows(ElasticsearchUnavailableException.class, () -> service.search(null, null, null, 0, 10));
	}

	@Test
	void indexUsesThePathIdAsTheDocumentId() {
		EventRequest request = new EventRequest(
				"Jazz Night", "Live jazz", "The Hall", "Boston", LocalDate.of(2026, 12, 20), "artist-42");

		service.index("event-42", request);

		verify(repository).index(org.mockito.ArgumentMatchers.argThat(event ->
				event.getId().equals("event-42") && event.getName().equals("Jazz Night")));
	}
}
