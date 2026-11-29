package com.findmyjob.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = ExperienceValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidExperience {
    String message() default "Years of experience must be a valid number between 0 and 60";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
