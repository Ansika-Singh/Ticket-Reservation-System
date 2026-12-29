package com.BooKTheShow.FiguringOut.MovieRepo;

import java.util.UUID;

import org.springframework.data.cassandra.repository.CassandraRepository;

public interface MovieRepository extends CassandraRepository<Movie, UUID> {

}
