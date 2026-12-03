package com.findmyjob.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Document(collection = "session_joins")
@Data
@NoArgsConstructor
public class SessionJoin {
    @Id
    private String id;

    private String sessionId;
    private String userId;
    private String sessionTitle;
    private String sessionSchedule;
    private String sessionDate;
    private LocalDateTime joinedAt;

    public SessionJoin(String sessionId, LocalDateTime joinedAt) {
        this.sessionId = sessionId;
        this.joinedAt = joinedAt;
    }

    public SessionJoin(String sessionId, String userId, String sessionTitle, String sessionSchedule, String sessionDate, LocalDateTime joinedAt) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.sessionTitle = sessionTitle;
        this.sessionSchedule = sessionSchedule;
        this.sessionDate = sessionDate;
        this.joinedAt = joinedAt;
    }
}
