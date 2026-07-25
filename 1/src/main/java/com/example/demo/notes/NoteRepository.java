package com.example.demo.notes;

import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Repository
public class NoteRepository {

	private final Map<Long, Note> notes = new ConcurrentHashMap<>();
	private final AtomicLong idSequence = new AtomicLong();

	public Collection<Note> findAll() {
		return notes.values();
	}

	public Optional<Note> findById(Long id) {
		return Optional.ofNullable(notes.get(id));
	}

	public Note save(Note note) {
		if (note.getId() == null) {
			note.setId(idSequence.incrementAndGet());
		}
		notes.put(note.getId(), note);
		return note;
	}

	public boolean deleteById(Long id) {
		return notes.remove(id) != null;
	}
}
