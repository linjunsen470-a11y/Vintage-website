import type { MigrationInterface, QueryRunner } from "typeorm";

export class MarketShippingRules1798381200705 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "market_shipping_rule" ("createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "code" character varying NOT NULL, "enabled" boolean NOT NULL DEFAULT true, "vatRatePercent" double precision NOT NULL, "fxRatePerUsd" double precision NOT NULL, "fxBufferPercent" double precision NOT NULL, "ratesJson" text NOT NULL, "id" SERIAL NOT NULL, CONSTRAINT "UQ_market_shipping_rule_code" UNIQUE ("code"), CONSTRAINT "PK_market_shipping_rule" PRIMARY KEY ("id"))`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "market_shipping_rule"`);
  }
}
