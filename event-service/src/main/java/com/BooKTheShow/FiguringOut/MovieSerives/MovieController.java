package com.BooKTheShow.FiguringOut.MovieSerives;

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

import com.BooKTheShow.FiguringOut.MovieRepo.Movie;

@RestController
@RequestMapping("/movieService")
public class MovieController {

    private final MovieService service;

    public MovieController(MovieService service) {
        this.service = service;
    }

    // Create Movie
    @PostMapping
    public Movie createMovie(@RequestBody Movie movie) {

        return service.createMovie(movie);
    }

    // Get All Movies
    @GetMapping
    public List<Movie> getAllMovies() {

        return service.getAllMovies();
    }

    // Get Movie By ID
    @GetMapping("/{id}")
    public Movie getMovieById(@PathVariable UUID id) {

        return service.getMovieById(id);
    }

    // Update Movie
    @PutMapping("/{id}")
    public Movie updateMovie(
            @PathVariable UUID id,
            @RequestBody Movie movie) {

        return service.updateMovie(id, movie);
    }

    // Delete Movie
    @DeleteMapping("/{id}")
    public String deleteMovie(@PathVariable UUID id) {

        service.deleteMovie(id);

        return "Movie deleted successfully";
    }
}