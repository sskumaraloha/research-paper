package com.theuns.optionchain;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Backend for user accounts and user-owned, non-market data only (CLAUDE.md A1). Kite/Gemini keys,
 * tokens and market data never reach this application.
 */
@SpringBootApplication
public class OptionChainApplication {

  public static void main(String[] args) {
    SpringApplication.run(OptionChainApplication.class, args);
  }
}
