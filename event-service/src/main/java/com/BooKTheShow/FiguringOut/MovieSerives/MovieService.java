package com.BooKTheShow.FiguringOut.MovieSerives;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.BooKTheShow.FiguringOut.MovieRepo.Movie;
import com.BooKTheShow.FiguringOut.MovieRepo.MovieRepository;

@Service
public class MovieService {

    private final MovieRepository repository;

    public MovieService(MovieRepository repository) {
        this.repository = repository;
    }

    // Create Movie
    public Movie createMovie(Movie movie) {

        movie.setId(UUID.randomUUID());

        return repository.save(movie);
    }

    // Get All Movies
    public List<Movie> getAllMovies() {

        return repository.findAll();
    }

    // Get Movie By ID
    public Movie getMovieById(UUID id) {

        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Movie not found"));
    }

    // Update Movie
    public Movie updateMovie(UUID id, Movie updatedMovie) {

        Movie existingMovie = getMovieById(id);

        existingMovie.setTitle(updatedMovie.getTitle());

        existingMovie.setActors(updatedMovie.getActors());

        existingMovie.setSeats(updatedMovie.getSeats());

        return repository.save(existingMovie);
    }

    // Delete Movie
    public void deleteMovie(UUID id) {

        if (!repository.existsById(id)) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Movie not found");
        }

        repository.deleteById(id);
    }
}
