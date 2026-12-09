import { useEffect, useState } from 'react';
import { Button, Card } from '@acme/ui';

interface Product {
  id: string;
  name: string;
  price: number;
  inStock: boolean;
}

export function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/products')
      .then((res) => res.json())
      .then(setProducts);
  }, []);

  const total = products
    .filter((p) => cart.includes(p.id))
    .reduce((sum, p) => sum + p.price, 0);

  return (
    <main className="shop">
      <header>
        <h1>Acme Store</h1>
        <span className="cart">{cart.length} items · ${total.toFixed(2)}</span>
      </header>

      <section className="grid">
        {products.map((product) => (
          <Card key={product.id} title={product.name}>
            <p>${product.price.toFixed(2)}</p>
            <Button
              disabled={!product.inStock}
              onClick={() => setCart([...cart, product.id])}
            >
              {product.inStock ? 'Add to cart' : 'Sold out'}
            </Button>
          </Card>
        ))}
      </section>
    </main>
  );
}
