package com.SearchService.FiguringOut.service;

import java.time.LocalDate;
import java.util.List;

import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClientException;

import com.SearchService.FiguringOut.dto.BulkEventRequest;
import com.SearchService.FiguringOut.dto.BulkIndexResponse;
import com.SearchService.FiguringOut.dto.EventRequest;
import com.SearchService.FiguringOut.dto.SearchResponse;
import com.SearchService.FiguringOut.exception.ElasticsearchUnavailableException;
import com.SearchService.FiguringOut.model.EventDocument;
import com.SearchService.FiguringOut.repository.EventSearchRepository;

@Service
public class EventSearchService {

	private final EventSearchRepository repository;

	public EventSearchService(EventSearchRepository repository) {
		this.repository = repository;
	}

	public SearchResponse search(String searchTerm, String location, LocalDate date, int page, int size) {
		try {
			EventSearchRepository.SearchResult result = repository.search(searchTerm, location, date, page, size);
			long totalPages = result.totalHits() == 0 ? 0 : 1 + (result.totalHits() - 1) / size;
			return new SearchResponse(result.eventIds(), page, size, result.totalHits(), totalPages);
		} catch (DataAccessException | RestClientException exception) {
			throw new ElasticsearchUnavailableException(exception);
		}
	}

	public List<EventDocument> getAll(int page, int size) {
		try {
			return repository.findAll(page, size);
		} catch (DataAccessException | RestClientException exception) {
			throw new ElasticsearchUnavailableException(exception);
		}
	}

	public EventDocument index(String id, EventRequest request) {
		try {
			return repository.index(toDocument(id, request));
		} catch (DataAccessException | RestClientException exception) {
			throw new ElasticsearchUnavailableException(exception);
		}
	}

	public BulkIndexResponse indexAll(List<BulkEventRequest> events) {
		if (events.stream().anyMatch(event -> !StringUtils.hasText(event.id()))) {
			throw new IllegalArgumentException("Every bulk event must have an id");
		}
		try {
			List<EventDocument> documents = events.stream()
					.map(event -> toDocument(event.id(), new EventRequest(event.name(), event.description(),
							event.venue(), event.location(), event.eventDate(), event.artistId())))
					.toList();

			repository.indexAll(documents);
			List<BulkIndexResponse.IndexedEvent> indexed = documents.stream()
					.map(d -> new BulkIndexResponse.IndexedEvent(
							d.getName(), d.getDescription(), d.getVenue(), d.getLocation()))
					.toList();
			return new BulkIndexResponse(documents.size(), indexed);
		} catch (DataAccessException | RestClientException exception) {
			throw new ElasticsearchUnavailableException(exception);
		}
	}

	public void delete(String id) {
		try {
			repository.delete(id);
		} catch (DataAccessException | RestClientException exception) {
			throw new ElasticsearchUnavailableException(exception);
		}
	}

	private EventDocument toDocument(String id, EventRequest request) {
		return new EventDocument(id, request.name(), request.description(), request.venue(),
				request.location(), request.eventDate(), request.artistId());
	}

}
