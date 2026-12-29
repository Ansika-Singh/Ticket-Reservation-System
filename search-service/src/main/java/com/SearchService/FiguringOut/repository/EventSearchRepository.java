package com.SearchService.FiguringOut.repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.mapping.IndexCoordinates;
import org.springframework.data.elasticsearch.core.query.IndexQuery;
import org.springframework.data.elasticsearch.core.query.IndexQueryBuilder;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import com.SearchService.FiguringOut.model.EventDocument;
import co.elastic.clients.elasticsearch._types.SortOptions;
import co.elastic.clients.elasticsearch._types.SortOrder;
import co.elastic.clients.elasticsearch._types.query_dsl.BoolQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.Query;

@Repository
public class EventSearchRepository {

	private final ElasticsearchOperations operations;

	public EventSearchRepository(ElasticsearchOperations operations) {
		this.operations = operations;
	}

	public List<EventDocument> findAll(int page, int size) {
		NativeQuery query = NativeQuery.builder()
				.withQuery(Query.of(q -> q.matchAll(m -> m)))
				.withSort(List.of(
						SortOptions.of(s -> s.field(f -> f.field("eventDate").order(SortOrder.Asc))),
						SortOptions.of(s -> s.field(f -> f.field("id").order(SortOrder.Asc)))))
				.withPageable(PageRequest.of(page, size))
				.build();
		SearchHits<EventDocument> hits = operations.search(query, EventDocument.class);
		return hits.getSearchHits().stream().map(hit -> hit.getContent()).toList();
	}

	public SearchResult search(String searchTerm, String location, LocalDate date, int page, int size) {
		BoolQuery.Builder boolQuery = new BoolQuery.Builder();

		// used StringUtils rather then string , coz it will handle nullpointer
		// exception
		// .hasText and all are the methods of StringUtils class
		if (StringUtils.hasText(searchTerm)) {

			// multiMatch query is used to search several field in one text
			boolQuery.must(Query.of(query -> query.multiMatch(multiMatch -> multiMatch
					.query(searchTerm)
					.fields("name^3", "description", "venue")
					.fuzziness("AUTO")))); // this will help to find the similar words in the search term, if user type
											// wrong word then it will find the similar word and return the result
		} else {
			boolQuery.must(Query.of(query -> query.matchAll(matchAll -> matchAll)));
		}
		if (StringUtils.hasText(location)) {
			boolQuery.filter(Query.of(query -> query.term(term -> term.field("location").value(location))));
		}
		if (date != null) {
			boolQuery.filter(Query.of(query -> query.term(term -> term.field("eventDate").value(date.toString()))));
		}

		List<SortOptions> sorts = new ArrayList<>();
		if (StringUtils.hasText(searchTerm)) {
			sorts.add(SortOptions.of(sort -> sort.score(score -> score.order(SortOrder.Desc))));
		}
		sorts.add(SortOptions.of(sort -> sort.field(field -> field.field("eventDate").order(SortOrder.Asc))));
		sorts.add(SortOptions.of(sort -> sort.field(field -> field.field("id").order(SortOrder.Asc))));

		NativeQuery query = NativeQuery.builder()
				.withQuery(Query.of(value -> value.bool(boolQuery.build())))
				.withSort(sorts)
				.withPageable(PageRequest.of(page, size))
				.withTrackTotalHits(true)
				.build();
		SearchHits<EventDocument> hits = operations.search(query, EventDocument.class);
		List<String> eventIds = hits.getSearchHits().stream().map(hit -> hit.getId()).toList();
		return new SearchResult(eventIds, hits.getTotalHits());
	}

	public EventDocument index(EventDocument event) {
		operations.index(indexQuery(event), IndexCoordinates.of("events"));
		return event;
	}

	public List<EventDocument> indexAll(List<EventDocument> events) {
		List<IndexQuery> queries = events.stream().map(this::indexQuery).toList();
		operations.bulkIndex(queries, IndexCoordinates.of("events"));
		return events;
	}

	public void delete(String id) {
		operations.delete(id, EventDocument.class);
	}

	private IndexQuery indexQuery(EventDocument event) {
		return new IndexQueryBuilder().withId(event.getId()).withObject(event).build();
	}

	public record SearchResult(List<String> eventIds, long totalHits) {
	}
}
