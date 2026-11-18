import { useContext } from 'react';
import CatalogContext from '../context/CatalogContext';

export default function useCatalog() {
  return useContext(CatalogContext);
}
