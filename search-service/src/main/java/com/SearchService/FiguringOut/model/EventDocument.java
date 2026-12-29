package com.SearchService.FiguringOut.model;

import java.time.LocalDate;

import org.springframework.data.elasticsearch.annotations.Document;
import org.springframework.data.elasticsearch.annotations.Field;
import org.springframework.data.elasticsearch.annotations.FieldType;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
@Document(indexName = "events", createIndex = false)
public class EventDocument {

	@Field(type = FieldType.Keyword) // field is basically like a column in sql or cql
	private String id;

	@Field(type = FieldType.Text)
	private String name;

	@Field(type = FieldType.Text)
	private String description;

	@Field(type = FieldType.Text)
	private String venue;

	@Field(type = FieldType.Keyword)
	private String location;

	@Field(type = FieldType.Date)
	private LocalDate eventDate;

	@Field(type = FieldType.Keyword)
	private String artistId;

}
