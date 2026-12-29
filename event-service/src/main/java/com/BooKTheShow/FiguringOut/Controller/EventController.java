package com.BooKTheShow.FiguringOut.Controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.BooKTheShow.FiguringOut.Repository.Event;
import com.BooKTheShow.FiguringOut.Service.EventService;


// "/events" is the route in the API contract (GET /events/:id); "/eventService"
// is the original prefix and is kept so existing callers keep working.
@RestController
@RequestMapping({"/events", "/eventService"})
public class EventController {

    private final EventService service;

    public EventController(EventService service) {
        this.service = service;
    }

    // Create Event
    @PostMapping
    public Event createEvent(@RequestBody Event event) {

        return service.createEvent(event);
    }

    // Get All Events
    @GetMapping
    public List<Event> getAllEvents() {

        return service.getAllEvents();
    }

    // Get Event By ID
    @GetMapping("/{id}")
    public Event getEventById(@PathVariable UUID id) {

        return service.getEventById(id);
    }

    // Update Event
    @PutMapping("/{id}")
    public Event updateEvent(
            @PathVariable UUID id,
            @RequestBody Event event) {

        return service.updateEvent(id, event);
    }

    // Delete Event
    @DeleteMapping("/{id}")
    public String deleteEvent(@PathVariable UUID id) {

        service.deleteEvent(id);

        return "Event deleted successfully";
    }
}
