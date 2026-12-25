package com.SearchService.FiguringOut.exception;

public class ElasticsearchUnavailableException extends RuntimeException {

	public ElasticsearchUnavailableException(Throwable cause) {
		super("Elasticsearch is unavailable", cause);
	}
}
