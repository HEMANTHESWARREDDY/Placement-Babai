package com.findmyjob.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Document(collection = "deleted_account_history")
@Data
public class DeletedAccountHistory {
    @Id
    private String id;

    private String originalId;
    private String accountType; // "USER", "MENTOR", "ADMIN"
    private String fullName;
    private String username;
    private String email;
    private String phoneNumber;
    private String details;
    private String deletedBy;
    private LocalDateTime originalCreatedAt;
    private LocalDateTime deletedAt = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
    private String snapshotJson;
}
