package com.findmyjob.repository;

import com.findmyjob.model.SessionJoin;
import org.springframework.data.mongodb.repository.MongoRepository;
import java.time.LocalDateTime;
import java.util.List;

public interface SessionJoinRepository extends MongoRepository<SessionJoin, String> {
    long countByJoinedAtAfter(LocalDateTime date);
    long countByJoinedAtBetween(LocalDateTime start, LocalDateTime end);
    long countBySessionId(String sessionId);
    List<SessionJoin> findByUserIdOrderByJoinedAtDesc(String userId);
}
