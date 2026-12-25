package com.BooKTheShow.FiguringOut.Controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;

import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.BooKTheShow.FiguringOut.DTO.ReservationResponse;

import com.BooKTheShow.FiguringOut.Service.EventService;

@RestController
@RequestMapping("/eventServiceFeignClient")
public class FiegnClientController {

    private final EventService service;

    public FiegnClientController(EventService service) {
        this.service = service;
    }

    @PutMapping("/{id}")
    public ReservationResponse ReserveEvent(@PathVariable UUID id, @RequestParam List<String> requestedSeats) {
        return service.reserveEvent(id, requestedSeats);
    }

}
