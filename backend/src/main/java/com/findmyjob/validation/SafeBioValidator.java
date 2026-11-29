package com.findmyjob.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.regex.Pattern;

public class SafeBioValidator implements ConstraintValidator<SafeBio, String> {

    private static final Pattern UNSAFE_HTML_PATTERN = Pattern.compile(
            "<[^>]*>|javascript:|on\\w+\\s*=",
            Pattern.CASE_INSENSITIVE
    );

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles empty
        }
        String trimmed = value.trim();
        if (trimmed.length() < 50 || trimmed.length() > 500) {
            return false;
        }
        return !UNSAFE_HTML_PATTERN.matcher(trimmed).find();
    }
}
