import { DeepPartial, VendureEntity } from "@vendure/core";
import { Column, Entity, Index } from "typeorm";

@Entity("market_shipping_rule")
@Index(["code"], { unique: true })
export class MarketShippingRule extends VendureEntity {
  constructor(input?: DeepPartial<MarketShippingRule>) {
    super(input);
  }

  @Column({ type: "varchar" })
  code: string;

  @Column({ type: "boolean", default: true })
  enabled: boolean;

  @Column({ type: "float" })
  vatRatePercent: number;

  @Column({ type: "float" })
  fxRatePerUsd: number;

  @Column({ type: "float" })
  fxBufferPercent: number;

  /** Serialized ForwarderRateRow[] JSON for this destination country */
  @Column({ type: "text" })
  ratesJson: string;
}
