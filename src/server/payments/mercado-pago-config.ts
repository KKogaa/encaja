export const mercadoPagoConfig = {
  ordersUrl: "https://api.mercadopago.com/v1/orders",
  orderLifetime: "P1D",
  orderLifetimeMs: 24 * 60 * 60 * 1000,
};

export const mercadoPagoOrderId = /^ORD[A-Z0-9]{10,60}$/;
