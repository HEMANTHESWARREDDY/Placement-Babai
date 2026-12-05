package com.findmyjob.model;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Document(collection = "email_otps")
@CompoundIndex(name = "email_purpose_idx", def = "{'emailNormalized': 1, 'purpose': 1}", unique = true)
@Data
public class EmailOtp {
    @Id
    private String id;

    private String emailNormalized;
    private String purpose; // USER_REGISTER, USER_RESET, MENTOR_REGISTER, MENTOR_RESET

    // Stored strictly as BCrypt hash — never plain text
    private String otpHash;

    // One-time verification token hash issued after OTP succeeds
    private String verificationTokenHash;

    private boolean verified = false;
    private int attempts = 0;

    private LocalDateTime lastSentAt;
    private LocalDateTime expiresAt;

    @Indexed(expireAfterSeconds = 900)
    private LocalDateTime createdAt = LocalDateTime.now();
}
