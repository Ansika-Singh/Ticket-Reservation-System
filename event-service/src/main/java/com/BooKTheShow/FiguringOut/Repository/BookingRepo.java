package com.BooKTheShow.FiguringOut.Repository;

import java.util.UUID;

import org.springframework.data.cassandra.repository.CassandraRepository;

public interface BookingRepo extends CassandraRepository<Event, UUID> {

}
