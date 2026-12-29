package com.SearchService.FiguringOut.config;

import java.util.List;
import java.util.Map;

import co.elastic.clients.elasticsearch._types.ElasticsearchException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataAccessException;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.document.Document;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

import com.SearchService.FiguringOut.model.EventDocument;

@Component
public class EventIndexInitializer implements ApplicationRunner {

	private static final Logger LOGGER = LoggerFactory.getLogger(EventIndexInitializer.class);

	private final ElasticsearchOperations operations;

	public EventIndexInitializer(ElasticsearchOperations operations) {
		this.operations = operations;
	}

	@Override
	public void run(ApplicationArguments args) {
		try {
			var indexOperations = operations.indexOps(EventDocument.class);
			if (!indexOperations.exists()) {
				indexOperations.create(indexSettings(), indexMapping());
			}
		} catch (DataAccessException | RestClientException | ElasticsearchException exception) {
			LOGGER.warn(
					"Could not ensure the events index exists; requests will return 503 until Elasticsearch is available",
					exception);
		}
	}

	private Map<String, Object> indexSettings() {
		return Map.of(
				"number_of_shards", 1, // number of shards for the indeex
				"number_of_replicas", 1, // number of replicas for the index
				"analysis", Map.of(
						"normalizer", Map.of(
								"lowercase_normalizer", Map.of(
										"type", "custom",
										"filter", List.of("lowercase")))));
	}

	private Document indexMapping() {
		return Document.parse("""
				{
				  "properties": {
				    "id": { "type": "keyword" },
				    "name": { "type": "text" },
				    "description": { "type": "text" },
				    "venue": {
				      "type": "text",
				      "fields": { "keyword": { "type": "keyword" } }
				    },
				    "location": { "type": "keyword", "normalizer": "lowercase_normalizer" },
				    "eventDate": { "type": "date", "format": "yyyy-MM-dd" },
				    "artistId": { "type": "keyword" }
				  }
				}
				""");
	}
}
