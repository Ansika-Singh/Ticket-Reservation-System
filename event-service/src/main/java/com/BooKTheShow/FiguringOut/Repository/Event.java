package com.BooKTheShow.FiguringOut.Repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.cassandra.core.mapping.Table;
import org.springframework.data.cassandra.core.mapping.PrimaryKey;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonInclude;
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

    // Display fields from the API contract (docs/api-contracts.md, EventItem).
    // They are left out of the JSON when not set, so the frontend keeps using
    // its own defaults instead of receiving null.
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String showTime;

    // One of: Movies, Concerts, Comedy, Sports
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String category;

    // Unit ticket price in INR
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Integer price;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String posterUrl;

    // Optional badge, for example "IMAX 3D"
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String formatTag;

    // Optional UI theme: crimson, amber, slate or emerald
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String posterTheme;
}