package com.findmyjob.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import lombok.Data;
import java.time.LocalDateTime;

@Document(collection = "users")
@Data
public class User {
    @Id
    private String id;

    private String fullName;

    private String username;
    @Indexed(unique = true, sparse = true)
    private String usernameNormalized;

    private String email;
    @Indexed(unique = true, sparse = true)
    private String emailNormalized;

    private String phoneNumber;
    @Indexed(unique = true, sparse = true)
    private String phoneNormalized;

    private String password; // stored as BCrypt hash

    private boolean emailVerified = false;
    private boolean active = false;

    private String emailOtp;
    private LocalDateTime emailOtpExpiry;

    private int xp = 0;
    private int dailyXp = 0;
    private String dailyXpDate;
    private int streakDays = 0;
    private java.time.LocalDate lastPracticeDate;
    private java.util.Map<String, java.util.Map<String, Object>> dailyGameRecords = new java.util.HashMap<>();

    private String profileImage;
    private String headline;
    private String location;
    private String bio;
    private String linkedinUrl;

    private LocalDateTime createdAt = LocalDateTime.now();
}
