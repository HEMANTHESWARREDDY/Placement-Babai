package com.findmyjob.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.net.URI;
import java.util.Locale;

public class LinkedInUrlValidator implements ConstraintValidator<ValidLinkedInUrl, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles empty
        }
        try {
            URI uri = URI.create(value.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return false;
            }
            String host = uri.getHost();
            if (host == null) {
                return false;
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            if (!lowerHost.equals("linkedin.com") && !lowerHost.endsWith(".linkedin.com")) {
                return false;
            }
            String path = uri.getPath();
            if (path == null) {
                return false;
            }
            // Must contain /in/<profile-slug> with valid characters
            return path.matches("^/in/[A-Za-z0-9\\-_%]+/?$");
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
