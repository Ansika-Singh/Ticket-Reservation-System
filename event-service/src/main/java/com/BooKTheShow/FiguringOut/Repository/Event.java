package com.BooKTheShow.FiguringOut.Repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.cassandra.core.mapping.Table;
import org.springframework.data.cassandra.core.mapping.PrimaryKey;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

@Table("events")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Event {

    @PrimaryKey
    private UUID id;

    private String venue;

    private String artistId;

    private String name;

    private String description;

    // JSON name is "seat_ids" (API contract); "seats" is still accepted on input.
    // The Cassandra column and the Elasticsearch field stay "seats".
    @JsonProperty("seat_ids")
    @JsonAlias("seats")
    private List<String> seats;
    private String location;

    private String eventDate;
}