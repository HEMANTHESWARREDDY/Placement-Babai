package com.findmyjob.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.*;

public class SkillsValidator implements ConstraintValidator<ValidSkills, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles empty
        }
        List<String> normalized = normalizeSkills(value);
        if (normalized.isEmpty() || normalized.size() > 20) {
            return false;
        }
        for (String skill : normalized) {
            if (skill.length() < 2 || skill.length() > 50) {
                return false;
            }
        }
        return true;
    }

    public static List<String> normalizeSkills(String raw) {
        if (raw == null || raw.isBlank()) {
            return Collections.emptyList();
        }
        Map<String, String> deduped = new LinkedHashMap<>();
        for (String part : raw.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                deduped.putIfAbsent(trimmed.toLowerCase(Locale.ROOT), trimmed);
            }
        }
        return new ArrayList<>(deduped.values());
    }
}
