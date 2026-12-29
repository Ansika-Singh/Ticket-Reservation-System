package com.BooKTheShow.FiguringOut.MovieRepo;

import java.util.List;
import java.util.UUID;

import org.springframework.data.cassandra.core.mapping.PrimaryKey;
import org.springframework.data.cassandra.core.mapping.Table;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Table("movies")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class Movie {

    @PrimaryKey
    private UUID id;

    private String title;

    private List<String> actors;

    private List<String> seats;
}