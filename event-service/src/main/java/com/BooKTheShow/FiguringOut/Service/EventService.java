package com.BooKTheShow.FiguringOut.Service;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.BooKTheShow.FiguringOut.DTO.ReservationResponse;
import com.BooKTheShow.FiguringOut.Repository.BookingRepo;
import com.BooKTheShow.FiguringOut.Repository.Event;

@Service
public class EventService {

    private final BookingRepo repository;

    public EventService(BookingRepo repository) {
        this.repository = repository;
    }

    // Create Event
    public Event createEvent(Event event) {

        event.setId(UUID.randomUUID());

        return repository.save(event);
    }

    // Get All Events
    public List<Event> getAllEvents() {

        return repository.findAll();
    }

    // Get Event By ID
    public Event getEventById(UUID id) {

        return repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Event not found"));
    }

    // Update Event
    public Event updateEvent(UUID id, Event updatedEvent) {

        Event existingEvent = getEventById(id);

        existingEvent.setVenue(updatedEvent.getVenue());
        existingEvent.setArtistId(updatedEvent.getArtistId());
        existingEvent.setName(updatedEvent.getName());
        existingEvent.setDescription(updatedEvent.getDescription());
        existingEvent.setSeats(updatedEvent.getSeats());
        existingEvent.setLocation(updatedEvent.getLocation());
        existingEvent.setEventDate(updatedEvent.getEventDate());

        return repository.save(existingEvent);
    }

    // Delete Event
    public void deleteEvent(UUID id) {

        if (!repository.existsById(id)) {
            throw new RuntimeException("Event not found");
        }

        repository.deleteById(id);
    }

    public ReservationResponse reserveEvent(UUID id, List<String> requestedSeats) {

        Event event = getEventById(id);

        List<String> availableSeats = event.getSeats();

        if (!availableSeats.containsAll(requestedSeats)) {
            throw new RuntimeException("Some seats are not available");
        }

        availableSeats.removeAll(requestedSeats);

        event.setSeats(availableSeats);

        repository.save(event);

        ReservationResponse response = new ReservationResponse();

        response.setEventId(event.getId());
        response.setEventName(event.getName());
        response.setVenue(event.getVenue());
        response.setArtistId(event.getArtistId());
        response.setReservedSeats(requestedSeats);
        response.setAvailableSeats(availableSeats);

        return response;
    }
}
