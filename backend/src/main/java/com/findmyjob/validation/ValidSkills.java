package com.findmyjob.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = SkillsValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidSkills {
    String message() default "Provide 1-20 comma-separated skills, each 2-50 characters";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
