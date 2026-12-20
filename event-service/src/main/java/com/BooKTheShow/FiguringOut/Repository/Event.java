package com.BooKTheShow.FiguringOut.Repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.cassandra.core.mapping.Table;
import org.springframework.data.cassandra.core.mapping.PrimaryKey;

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

    private List<String> seats;
    private String location;

    private String eventDate;
}