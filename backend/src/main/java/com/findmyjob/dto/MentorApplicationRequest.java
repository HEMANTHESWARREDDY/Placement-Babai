package com.findmyjob.dto;

import com.findmyjob.validation.*;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class MentorApplicationRequest {

    @NotBlank(message = "Full name is required")
    @Pattern(
        regexp = "^\\s*[\\p{L}][\\p{L}\\s\\-']{1,98}[\\p{L}\\s\\-']?\\s*$",
        message = "Full name must be 3-100 characters using only letters, spaces, hyphens, and apostrophes"
    )
    private String name;

    @NotBlank(message = "Email address is required")
    @Size(max = 254, message = "Email address must not exceed 254 characters")
    @Email(message = "Invalid email format")
    private String email;

    private String verificationToken;

    @NotBlank(message = "Phone number is required")
    @ValidPhone
    private String phone;

    @NotBlank(message = "Current company is required")
    @Size(min = 2, max = 100, message = "Current company must be between 2 and 100 characters")
    @Pattern(
        regexp = "^[\\p{L}0-9\\s.,&\\-'()/ +]{2,100}$",
        message = "Current company contains unsupported characters"
    )
    private String company;

    @NotBlank(message = "Job title/role is required")
    @Size(min = 2, max = 100, message = "Job title/role must be between 2 and 100 characters")
    @Pattern(
        regexp = "^[\\p{L}0-9\\s.,&\\-'()/+#]{2,100}$",
        message = "Job title/role contains unsupported characters"
    )
    private String role;

    @NotBlank(message = "Years of experience is required")
    @ValidExperience
    private String experience;

    @NotBlank(message = "LinkedIn profile URL is required")
    @ValidLinkedInUrl
    private String linkedin;

    @NotBlank(message = "Expertise/skills are required")
    @ValidSkills
    private String skills;

    @NotBlank(message = "Short bio is required")
    @SafeBio
    private String bio;

    @NotBlank(message = "Education/degree is required")
    @Size(min = 2, max = 150, message = "Education/degree must be between 2 and 150 characters")
    @Pattern(
        regexp = "^[\\p{L}0-9\\s.,&\\-'()/ +]{2,150}$",
        message = "Education/degree contains unsupported characters"
    )
    private String education;

    @NotBlank(message = "Username is required")
    @Size(min = 3, max = 20, message = "Username must be between 3 and 20 characters")
    @Pattern(
        regexp = "^[a-zA-Z0-9_]{3,20}$",
        message = "Username may only contain letters, numbers, and underscores (no spaces or special characters)"
    )
    private String username;

    @NotBlank(message = "Password is required")
    @Size(min = 8, max = 64, message = "Password must be between 8 and 64 characters")
    @Pattern(
        regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s])\\S{8,64}$",
        message = "Password must be 8-64 chars with uppercase, lowercase, number, special character, and no whitespace"
    )
    private String password;

    @NotBlank(message = "Confirm password is required")
    private String confirmPassword;

    private Boolean isAvailable = false;

    @AssertTrue(message = "Full name must be between 3 and 100 characters")
    public boolean isNameLengthValid() {
        if (name == null || name.isBlank()) return true;
        int len = name.trim().length();
        return len >= 3 && len <= 100;
    }

    @AssertTrue(message = "Passwords do not match")
    public boolean isPasswordsMatching() {
        if (password == null || confirmPassword == null) {
            return true;
        }
        return password.equals(confirmPassword);
    }
}
