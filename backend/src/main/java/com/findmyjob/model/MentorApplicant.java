package com.findmyjob.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Data;
import java.time.LocalDateTime;

@Document(collection = "mentor_applicants")
@Data
public class MentorApplicant {
    @Id
    private String id;

    private String name;
    private String email;
    @Indexed(unique = true, sparse = true)
    private String emailNormalized;
    private String phone;
    @Indexed(unique = true, sparse = true)
    private String phoneNormalized;
    private boolean emailVerified = false;
    private String emailVerificationToken;
    private String company;
    private String role;
    private String experience;
    private String linkedin;
    private String skills;
    private String bio;
    private String education;

    private String status = "PENDING"; // PENDING, APPROVED, REJECTED

    // Login credentials set at registration
    private String username;
    @Indexed(unique = true, sparse = true)
    private String usernameNormalized;
    private String password; // stored as BCrypt hash

    private LocalDateTime createdAt = LocalDateTime.now();
}
