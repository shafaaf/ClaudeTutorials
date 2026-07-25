# Demo Notes API

Tutorial from: https://www.youtube.com/watch?v=yngPlYm23YU

https://www.baeldung.com/spring-boot-rest-api

A minimal Spring Boot REST API for managing notes. Notes are stored in memory
(a `ConcurrentHashMap`), so data resets every time the app restarts — there is
no database.

## Tech stack

- Java 17
- Spring Boot 4.1.0 (`spring-boot-starter-web`, `spring-boot-starter-actuator`)
- Maven (via the included `mvnw` wrapper)

## Project structure

```
src/main/java/com/example/demo/
├── DemoApplication.java          # Spring Boot entry point
└── notes/
    ├── Note.java                 # Note model (id, title, content)
    ├── NoteController.java       # REST endpoints under /api/notes
    └── NoteRepository.java       # In-memory storage
```

## Prerequisites

- Java 17+ installed (`java -version`)
- No need to install Maven separately — use the bundled wrapper (`./mvnw`)

## Running the app

From the project root:

```bash
./mvnw spring-boot:run
```

Or build a jar and run it:

```bash
./mvnw clean package
java -jar target/demo-0.0.1-SNAPSHOT.jar
```

The app starts on **http://localhost:8080** by default.

## API endpoints

Base path: `/api/notes`

| Method | Path              | Description         |
|--------|-------------------|----------------------|
| GET    | `/api/notes`      | List all notes       |
| GET    | `/api/notes/{id}` | Get a note by id     |
| POST   | `/api/notes`      | Create a new note    |
| PUT    | `/api/notes/{id}` | Update an existing note |
| DELETE | `/api/notes/{id}` | Delete a note by id   |

## Trying it out with curl

Make sure the app is running (`./mvnw spring-boot:run`) before running these.

### Create a note

```bash
curl -i -X POST http://localhost:8080/api/notes \
  -H "Content-Type: application/json" \
  -d '{"title": "Groceries", "content": "Milk, eggs, bread"}'
```

Response includes the generated `id`, e.g.:

```json
{"id":1,"title":"Groceries","content":"Milk, eggs, bread"}
```

### List all notes

```bash
curl -i http://localhost:8080/api/notes
```

### Get a note by id

```bash
curl -i http://localhost:8080/api/notes/1
```

Returns `404 Not Found` if the id doesn't exist.

### Update a note

```bash
curl -i -X PUT http://localhost:8080/api/notes/1 \
  -H "Content-Type: application/json" \
  -d '{"title": "Groceries", "content": "Milk, eggs, bread, butter"}'
```

Returns `404 Not Found` if the id doesn't exist.

### Delete a note

```bash
curl -i -X DELETE http://localhost:8080/api/notes/1
```

Returns `204 No Content` on success, `404 Not Found` if the id doesn't exist.

## Actuator

Spring Boot Actuator is included, exposing operational endpoints such as:

```bash
curl -i http://localhost:8080/actuator/health
```

## Running tests

```bash
./mvnw test
```
