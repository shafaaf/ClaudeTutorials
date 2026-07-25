package com.example.demo.notes;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Collection;

@RestController
@RequestMapping("/api/notes")
public class NoteController {

	private final NoteRepository noteRepository;

	public NoteController(NoteRepository noteRepository) {
		this.noteRepository = noteRepository;
	}

	@GetMapping
	public Collection<Note> getAll() {
		return noteRepository.findAll();
	}

	@GetMapping("/{id}")
	public ResponseEntity<Note> getById(@PathVariable Long id) {
		return noteRepository.findById(id)
				.map(ResponseEntity::ok)
				.orElseGet(() -> ResponseEntity.notFound().build());
	}

	@PostMapping
	public ResponseEntity<Note> create(@RequestBody Note note) {
		note.setId(null);
		Note saved = noteRepository.save(note);
		return ResponseEntity.status(201).body(saved);
	}

	@PutMapping("/{id}")
	public ResponseEntity<Note> update(@PathVariable Long id, @RequestBody Note note) {
		return noteRepository.findById(id)
				.map(existing -> {
					note.setId(id);
					return ResponseEntity.ok(noteRepository.save(note));
				})
				.orElseGet(() -> ResponseEntity.notFound().build());
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> delete(@PathVariable Long id) {
		return noteRepository.deleteById(id)
				? ResponseEntity.noContent().build()
				: ResponseEntity.notFound().build();
	}
}
