package com.BooKTheShow.FiguringOut.Exceptions;

import java.util.List;

public class SeatsUnavailableException extends RuntimeException {

    public SeatsUnavailableException(List<String> unavailableSeats) {
        super("Seats already taken: " + String.join(", ", unavailableSeats));
    }
}
