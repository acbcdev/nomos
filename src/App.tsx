import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Coffee,
  Cookie,
  Grid2X2,
  Leaf,
  LockKeyhole,
  TriangleAlert,
  Wheat,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import "./App.css";

const products = [
  { name: "Café de la casa", category: "Bebidas", price: "$ 4.000", icon: Coffee, tone: "mint" },
  { name: "Té de hierbas", category: "Bebidas", price: "$ 3.000", icon: Leaf, tone: "pink" },
  { name: "Pan del día", category: "Panadería", price: "$ 4.000", icon: Wheat, tone: "lavender" },
  { name: "Galleta de avena", category: "Panadería", price: "$ 2.500", icon: Cookie, tone: "mint" },
];

function App() {
  const [accent, setAccent] = useState("menta");
  const [category, setCategory] = useState("Todos");
  const [selected, setSelected] = useState("Café de la casa");
  const [label, setLabel] = useState("");
  const [title, setTitle] = useState("Cuenta de ejemplo");
  const [invalid, setInvalid] = useState(false);
  const [applied, setApplied] = useState(false);
  const [state, setState] = useState("Normal");

  return (
    <div className="nomos-shell" data-accent={accent}>
      <a className="skip-link" href="#workspace">
        Ir al espacio de trabajo
      </a>
      <header className="brand-bar">
        <h1>
          Nomos<span aria-hidden="true">↗</span>
        </h1>
        <Badge variant="outline">Muestra visual · datos de ejemplo</Badge>
      </header>
      <main id="workspace">
        <section className="workspace-heading" aria-labelledby="workspace-title">
          <div>
            <p className="eyebrow">01 / ESPACIO DE TRABAJO</p>
            <h2 id="workspace-title">Todo en su lugar.</h2>
            <p>Gestiona la operación de tu negocio y tu equipo.</p>
          </div>
          <div className="accent-picker">
            <p className="eyebrow" id="accent-label">
              ACENTO DE LA MUESTRA
            </p>
            <ToggleGroup
              aria-labelledby="accent-label"
              value={[accent]}
              onValueChange={(values) => {
                if (values[0]) setAccent(values[0]);
              }}
            >
              {["Menta", "Lavanda", "Rosa"].map((name) => (
                <ToggleGroupItem key={name} value={name.toLowerCase()} aria-label={name}>
                  <span className="accent-dot" data-tone={name.toLowerCase()} aria-hidden="true" />
                  {name}
                  {accent === name.toLowerCase() && <Check aria-hidden="true" />}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="small-note">Prueba el color. Solo cambia esta muestra.</p>
          </div>
        </section>

        <div className="operation-grid">
          <section className="catalog-panel" aria-labelledby="products-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">EXPLORA LA COMPOSICIÓN</p>
                <h2 id="products-title">Productos de ejemplo</h2>
              </div>
              <span className="section-index" aria-hidden="true">
                01
              </span>
            </div>
            <ToggleGroup
              className="category-picker"
              aria-label="Categorías de ejemplo"
              value={[category]}
              onValueChange={(values) => {
                if (values[0]) setCategory(values[0]);
              }}
            >
              <ToggleGroupItem value="Todos">
                <Grid2X2 aria-hidden="true" />
                Todos
              </ToggleGroupItem>
              <ToggleGroupItem value="Bebidas">
                <Coffee aria-hidden="true" />
                Bebidas
              </ToggleGroupItem>
              <ToggleGroupItem value="Panadería">
                <Wheat aria-hidden="true" />
                Panadería
              </ToggleGroupItem>
            </ToggleGroup>
            <ToggleGroup
              className="product-grid"
              aria-label="Seleccionar un producto de muestra"
              value={[selected]}
              onValueChange={(values) => {
                if (values[0]) setSelected(values[0]);
              }}
            >
              {products
                .filter((product) => category === "Todos" || product.category === category)
                .map(({ name, category: group, price, icon: Icon, tone }) => (
                  <ToggleGroupItem
                    className="product-tile"
                    key={name}
                    value={name}
                    aria-label={name}
                  >
                    <span className="product-symbol" data-tone={tone}>
                      <Icon aria-hidden="true" />
                    </span>
                    <span className="product-category">{group}</span>
                    <span className="product-name">{name}</span>
                    <span className="product-price">{price}</span>
                    <span className="selection-label">
                      {selected === name ? (
                        <>
                          <Check aria-hidden="true" />
                          Seleccionado
                        </>
                      ) : (
                        "Ver selección"
                      )}
                    </span>
                  </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <p className="small-note catalog-note">
              Importes ilustrativos en COP. La selección no añade productos a una cuenta.
            </p>
          </section>

          <section className="account-panel" aria-labelledby="account-title">
            <div className="section-heading">
              <p className="eyebrow">VISTA DE UNA CUENTA</p>
              <Badge variant="outline">Ejemplo</Badge>
            </div>
            <h2 id="account-title">{title}</h2>
            <p className="account-subtitle">Una composición, de principio a fin.</p>
            <Separator />
            <dl className="account-lines">
              <div>
                <dt>
                  <span className="quantity">2</span>Café de la casa
                </dt>
                <dd>$ 8.000</dd>
              </div>
              <div>
                <dt>
                  <span className="quantity">1</span>Pan del día
                </dt>
                <dd>$ 4.000</dd>
              </div>
            </dl>
            <Separator />
            <div className="account-total">
              <p>
                Total de ejemplo <span>COP</span>
              </p>
              <strong>$ 12.000</strong>
            </div>
            <Dialog>
              <DialogTrigger render={<Button className="w-full" size="lg" />}>
                Revisar muestra
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </DialogTrigger>
              <DialogContent data-accent={accent} showCloseButton={false}>
                <DialogHeader>
                  <DialogTitle>Detalle de la muestra</DialogTitle>
                  <DialogDescription>
                    Datos sintéticos para revisar la identidad visual de Nomos. No representan una
                    venta.
                  </DialogDescription>
                </DialogHeader>
                <dl className="dialog-summary">
                  <div>
                    <dt>2 × Café de la casa</dt>
                    <dd>$ 8.000</dd>
                  </div>
                  <div>
                    <dt>1 × Pan del día</dt>
                    <dd>$ 4.000</dd>
                  </div>
                </dl>
                <Separator />
                <p className="dialog-total">
                  Total de ejemplo <strong>$ 12.000 COP</strong>
                </p>
                <DialogFooter>
                  <DialogClose render={<Button />}>Cerrar</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <p className="account-disclaimer">Esta muestra no registra operaciones.</p>
          </section>
        </div>

        <section className="controls-panel" aria-labelledby="controls-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">02 / LENGUAJE DE INTERFAZ</p>
              <h2 id="controls-title">Controles y estados</h2>
            </div>
            <span className="section-index" aria-hidden="true">
              02
            </span>
          </div>
          <Alert data-tone="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>Solo datos de ejemplo</AlertTitle>
            <AlertDescription>
              Los cambios se reinician al recargar. No se guardan ni se sincronizan.
            </AlertDescription>
          </Alert>
          <div className="controls-grid">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                setInvalid(!label.trim());
                setApplied(Boolean(label.trim()));
                if (label.trim()) setTitle(label.trim());
              }}
            >
              <FieldGroup>
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor="sample-label">Etiqueta de la muestra</FieldLabel>
                  <Input
                    id="sample-label"
                    placeholder="Ej. Mostrador de ejemplo"
                    maxLength={80}
                    value={label}
                    onChange={(event) => {
                      setLabel(event.target.value);
                      setApplied(false);
                    }}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? "label-help label-error" : "label-help"}
                  />
                  <FieldDescription id="label-help">
                    Cambia el título de la cuenta de ejemplo.
                  </FieldDescription>
                  {invalid && (
                    <FieldError id="label-error">Escribe una etiqueta para la muestra.</FieldError>
                  )}
                </Field>
                <Button type="submit">
                  Aplicar a la muestra
                  <Check data-icon="inline-end" aria-hidden="true" />
                </Button>
                {applied && (
                  <Alert role="status" data-tone="success">
                    <CheckCircle2 aria-hidden="true" />
                    <AlertTitle>Etiqueta aplicada a la muestra.</AlertTitle>
                    <AlertDescription>El cambio solo vive en esta pantalla.</AlertDescription>
                  </Alert>
                )}
              </FieldGroup>
            </form>
            <div className="state-preview">
              <p className="control-label" id="state-label">
                Estado de ejemplo
              </p>
              <ToggleGroup
                aria-labelledby="state-label"
                value={[state]}
                onValueChange={(values) => {
                  if (values[0]) setState(values[0]);
                }}
              >
                {["Normal", "Carga", "Error", "Bloqueo"].map((name) => (
                  <ToggleGroupItem key={name} value={name}>
                    {name}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <div className="state-result" aria-live="polite">
                {state === "Normal" && (
                  <Alert role="status" data-tone="success">
                    <CheckCircle2 aria-hidden="true" />
                    <AlertTitle>Muestra lista para explorar</AlertTitle>
                    <AlertDescription>
                      Selecciona otro estado para ver su presentación.
                    </AlertDescription>
                  </Alert>
                )}
                {state === "Carga" && (
                  <>
                    <Skeleton className="h-4 w-2/3" />
                    <Button disabled aria-busy="true">
                      <Spinner data-icon="inline-start" aria-hidden="true" />
                      Cargando muestra…
                    </Button>
                    <p className="small-note">Carga ilustrativa. Elige Normal para continuar.</p>
                  </>
                )}
                {state === "Error" && (
                  <>
                    <Alert data-tone="error">
                      <CircleAlert aria-hidden="true" />
                      <AlertTitle>No se pudo cargar la muestra</AlertTitle>
                      <AlertDescription>
                        Error ilustrativo. Ningún cambio se ha guardado.
                      </AlertDescription>
                    </Alert>
                    <Button variant="outline" onClick={() => setState("Normal")}>
                      Reintentar muestra
                    </Button>
                  </>
                )}
                {state === "Bloqueo" && (
                  <>
                    <Alert role="status">
                      <LockKeyhole aria-hidden="true" />
                      <AlertTitle>Acción bloqueada en esta muestra</AlertTitle>
                      <AlertDescription>
                        Este control ilustra un bloqueo; no ejecuta operaciones del negocio.
                      </AlertDescription>
                    </Alert>
                    <Button disabled>
                      <LockKeyhole data-icon="inline-start" aria-hidden="true" />
                      Acción no disponible
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
        <footer className="workspace-footer">
          <span>Nomos / Base visual</span>
          <a href="/ventas">Abrir ventas ↗</a>
          <a href="/configuracion">Configurar negocio, equipo y catálogo ↗</a>
          <a href="/turno">Preparar un celular ↗</a>
          <a href="/viabilidad/sync">Abrir prueba de sincronización ↗</a>
          <span>Diseñado para el día a día.</span>
        </footer>
      </main>
    </div>
  );
}
export default App;
