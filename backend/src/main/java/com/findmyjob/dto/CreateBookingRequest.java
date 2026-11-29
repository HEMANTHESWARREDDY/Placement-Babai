package com.findmyjob.dto;

import com.findmyjob.validation.SafeText;
import com.findmyjob.validation.ValidPhone;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateBookingRequest {

    @NotBlank(message = "Mentor selection is required")
    private String mentorId;

    @NotBlank(message = "Service type is required")
    @Size(max = 120, message = "Service type must not exceed 120 characters")
    private String serviceType;

    @NotBlank(message = "Full name is required")
    @Pattern(
        regexp = "^\\s*[\\p{L}][\\p{L}\\s\\-']{1,98}[\\p{L}\\s\\-']?\\s*$",
        message = "Full name must be 3-100 characters using only letters, spaces, hyphens, and apostrophes"
    )
    private String guestName;

    @NotBlank(message = "Email address is required")
    @Size(max = 254, message = "Email address must not exceed 254 characters")
    @Email(message = "Please enter a valid email address")
    private String guestEmail;

    @NotBlank(message = "WhatsApp number is required")
    @ValidPhone(message = "Please enter a valid international WhatsApp number (7-15 digits)")
    private String guestWhatsapp;

    @SafeText(maxLength = 500, message = "Notes must not exceed 500 characters and cannot contain HTML or script tags")
    private String customRequest;

    @NotBlank(message = "Booking date is required")
    @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$", message = "Booking date must be in YYYY-MM-DD format")
    private String bookingDate;

    @NotBlank(message = "Booking time is required")
    @Pattern(
        regexp = "^(0?[1-9]|1[0-2]):[0-5][0-9]\\s?(AM|PM)$",
        flags = Pattern.Flag.CASE_INSENSITIVE,
        message = "Booking time must be in HH:MM AM/PM format"
    )
    private String bookingTime;

    @Size(max = 100, message = "Idempotency key is too long")
    private String idempotencyKey;

    @AssertTrue(message = "Full name must be between 3 and 100 characters")
    public boolean isGuestNameLengthValid() {
        if (guestName == null || guestName.isBlank()) return true;
        int len = guestName.trim().length();
        return len >= 3 && len <= 100;
    }
}
